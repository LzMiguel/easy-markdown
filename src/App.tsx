import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EditorView } from '@codemirror/view';
import { undo, redo } from '@codemirror/commands';
import { ArrowDownUp, Columns2, Crosshair, Eye, Minimize2, PanelBottom, PanelTop } from 'lucide-react';
import { headings, renderBlocks, stats, type Block } from './markdown';
import { cleanAnchors, interpolate } from './scrollSync';
import type { FormatKind } from './format';
import * as fsApi from './services/fs';
import { basename, ext, isWithin, message, samePath, stem, type FileNode, type LineEnding, type Recent } from './services/fs';
import { exportDocument, type ExportFormat } from './services/export';
import { isTauri, onCloseRequested, onFsChanged, onPathsDropped } from './services/events';
import { Editor, runFormat } from './components/Editor';
import { Explorer, findParent } from './components/Explorer';
import { Menu, type MenuView, type Theme } from './components/Menu';
import { NavBar } from './components/NavBar';
import { Preview, previewAnchors } from './components/Preview';
import { StartScreen } from './components/StartScreen';
import { ConfirmDialog, IconButton, Toast, type ConfirmState, type ToastState } from './components/ui';

type Layout = {
  explorer: boolean; preview: boolean; scrollSync: boolean; statusBar: boolean;
  navbar: boolean; focus: boolean; reader: boolean; theme: Theme; autosave: boolean;
};
const DEFAULT_LAYOUT: Layout = {
  explorer: true, preview: true, scrollSync: true, statusBar: true, navbar: true, focus: false, reader: false,
  theme: 'dark', // Design-System.md: dark is the default
  autosave: true,
};
const loadLayout = (): Layout => {
  try { return { ...DEFAULT_LAYOUT, ...JSON.parse(localStorage.getItem('em.layout') ?? '{}') }; } catch { return DEFAULT_LAYOUT; }
};

/** The open document. `path` null = not saved to disk yet. `saved` is the text as last read or written. */
type Doc = { path: string | null; name: string; saved: string; lineEnding: LineEnding; mtime: number | null };
type Workspace = { root: string; tree: FileNode[] };

const NARROW = '(max-width: 760px)';
const AUTOSAVE_MS = 1000;
const RENDER_MS = 150;

function findNode(tree: FileNode[], path: string): FileNode | undefined {
  for (const n of tree) {
    if (samePath(n.path, path)) return n;
    const inner = n.isDir ? findNode(n.children, path) : undefined;
    if (inner) return inner;
  }
}

function uniqueName(base: string, extension: string, siblings: FileNode[]) {
  const taken = new Set(siblings.map((s) => s.name.toLowerCase()));
  let name = base + extension;
  for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${base} ${i}${extension}`;
  return name;
}

export default function App() {
  // ---------- state ----------
  const [workspace, setWorkspaceState] = useState<Workspace | null>(null);
  const [doc, setDocState] = useState<Doc | null>(null);
  const [loadKey, setLoadKey] = useState(0);
  const [initial, setInitial] = useState('');
  const [text, setText] = useState('');
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'error'>('idle');
  const [recents, setRecents] = useState<Recent[]>([]);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [hist, setHist] = useState({ undo: false, redo: false });
  const [layout, setLayout] = useState<Layout>(loadLayout);
  const [narrow, setNarrow] = useState(() => matchMedia(NARROW).matches);
  const [menu, setMenu] = useState<MenuView | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [toast, setToast] = useState<ToastState>(null);

  // Refs mirror state for async flows and event listeners that outlive a render.
  const docRef = useRef<Doc | null>(null);
  const textRef = useRef('');
  const wsRef = useRef<Workspace | null>(null);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const setDoc = (d: Doc | null) => { docRef.current = d; setDocState(d); };
  const setWorkspace = (w: Workspace | null) => { wsRef.current = w; setWorkspaceState(w); };

  const viewRef = useRef<EditorView | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const autoTimer = useRef<number | undefined>(undefined);
  const saveChain = useRef<Promise<boolean>>(Promise.resolve(true));
  const conflictOpen = useRef(false);
  const driver = useRef<{ pane: 'editor' | 'preview'; until: number } | null>(null);

  const dirty = !!doc && text !== doc.saved;
  const outline = useMemo(() => (menu === 'toc' ? headings(text) : []), [menu, text]);
  const closeToast = useCallback(() => setToast(null), []);
  const fail = (e: unknown) => setToast({ kind: 'error', sticky: true, text: message(e) });

  // ---------- loading documents ----------
  const load = (d: Doc, content: string) => {
    setDoc(d);
    setInitial(content);
    setText(content);
    textRef.current = content;
    setBlocks(renderBlocks(content));
    setLoadKey((k) => k + 1);
    setSaveState('idle');
  };

  const closeDoc = () => {
    setDoc(null);
    setInitial('');
    setText('');
    textRef.current = '';
    setBlocks([]);
    setLoadKey((k) => k + 1);
  };

  const refreshRecents = useCallback(async () => { try { setRecents(await fsApi.recentList()); } catch { /* the list is a convenience */ } }, []);
  const refreshTree = useCallback(async () => {
    const ws = wsRef.current;
    if (!ws) return;
    try { setWorkspace({ root: ws.root, tree: await fsApi.readTree(ws.root) }); } catch (e) { fail(e); }
  }, []);

  /** Ask what to do when the file on disk changed under unsaved edits. */
  const askConflict = (d: Doc): Promise<'mine' | 'disk' | 'cancel'> => {
    conflictOpen.current = true;
    return new Promise((resolve) => {
      const done = (r: 'mine' | 'disk' | 'cancel') => { conflictOpen.current = false; resolve(r); };
      setConfirm({
        title: `"${d.name}" changed on disk`,
        body: 'It was changed outside Easy Markdown after you opened it, and you have unsaved changes here.',
        confirm: 'Keep my version',
        alt: { label: 'Load the disk version', run: () => done('disk') },
        onConfirm: () => done('mine'),
        onCancel: () => done('cancel'),
      });
    });
  };

  const reloadFromDisk = async (path: string) => {
    try {
      const f = await fsApi.readFile(path);
      load({ path: f.path, name: f.name, saved: f.content, lineEnding: f.lineEnding, mtime: f.modifiedMs }, f.content);
    } catch (e) { fail(e); }
  };

  // ---------- saving ----------
  const doSave = async (as: boolean): Promise<boolean> => {
    clearTimeout(autoTimer.current);
    const d = docRef.current;
    if (!d) return true;
    const content = textRef.current;
    if (!as && d.path && content === d.saved) return true;

    let path = as ? null : d.path;
    if (path && d.mtime !== null) {
      // never silently overwrite edits made in another program
      const m = await fsApi.fileModified(path).catch(() => null);
      if (m === null) {
        setDoc({ ...d, path: null });
        setToast({ kind: 'error', sticky: true, text: `"${d.name}" was deleted or moved outside Easy Markdown. Use Save as to keep your text.` });
        return false;
      }
      if (m !== d.mtime) {
        const choice = await askConflict(d);
        if (choice === 'cancel') return false;
        if (choice === 'disk') { await reloadFromDisk(path); return true; }
      }
    }
    if (!path) {
      try { path = await fsApi.pickSavePath(stem(d.name)); } catch (e) { fail(e); return false; }
      if (!path) return false;
    }
    setSaveState('saving');
    try {
      const mtime = await fsApi.writeFile(path, content, d.lineEnding);
      const cur = docRef.current ?? d;
      setDoc({ ...cur, path, name: basename(path), saved: content, mtime });
      setSaveState('idle');
      if (!d.path || !samePath(d.path, path)) { void refreshTree(); void refreshRecents(); }
      return true;
    } catch (e) {
      setSaveState('error');
      setToast({ kind: 'error', sticky: true, text: `Not saved: ${message(e)}` });
      return false;
    }
  };
  // one save at a time, in order
  const save = (as = false) => (saveChain.current = saveChain.current.then(() => doSave(as)));

  /** Before replacing the open document or closing: true when it is safe to go on. */
  const ensureSaved = async (): Promise<boolean> => {
    const d = docRef.current;
    if (!d || textRef.current === d.saved) return true;
    if (d.path && layoutRef.current.autosave) return save();
    return new Promise((resolve) => {
      setConfirm({
        title: `Save changes to "${d.name}"?`,
        body: "Your changes will be lost if you don't save them.",
        confirm: 'Save',
        onConfirm: async () => resolve(await save()),
        alt: { label: "Don't save", run: () => resolve(true) },
        onCancel: () => resolve(false),
      });
    });
  };

  // ---------- opening ----------
  const openFile = async (path: string) => {
    if (docRef.current?.path && samePath(docRef.current.path, path)) return;
    if (!(await ensureSaved())) return;
    try {
      const f = await fsApi.readFile(path);
      load({ path: f.path, name: f.name, saved: f.content, lineEnding: f.lineEnding, mtime: f.modifiedMs }, f.content);
      setSelected(f.path);
      if (f.lossy) setToast({ kind: 'error', sticky: true, text: `"${f.name}" is not UTF-8: some characters could not be read, and saving will replace them.` });
      if (window.matchMedia(NARROW).matches) setLayout((l) => ({ ...l, explorer: false }));
    } catch (e) { fail(e); }
  };

  const openWorkspace = async (root: string) => {
    try {
      setWorkspace({ root, tree: await fsApi.readTree(root) });
      setExpanded(new Set());
      setSelected(null);
      setLayout((l) => ({ ...l, explorer: true }));
      void refreshRecents();
    } catch (e) { fail(e); }
  };

  const openOpened = (o: fsApi.Opened) => (o.isDir ? openWorkspace(o.path) : openFile(o.path));
  const openFileDialog = async () => { try { const o = await fsApi.pickFile(); if (o) await openOpened(o); } catch (e) { fail(e); } };
  const openFolderDialog = async () => { try { const o = await fsApi.pickFolder(); if (o) await openOpened(o); } catch (e) { fail(e); } };
  const openRecent = async (path: string) => { try { await openOpened(await fsApi.openRecent(path)); } catch (e) { fail(e); void refreshRecents(); } };

  const newFile = async () => {
    if (!(await ensureSaved())) return;
    load({ path: null, name: 'Untitled.md', saved: '', lineEnding: 'lf', mtime: null }, '');
    setTimeout(() => viewRef.current?.focus(), 0);
  };

  // ---------- boot + backend events ----------
  useEffect(() => {
    if (!isTauri()) return;
    void refreshRecents();
    const unsubs = [
      onFsChanged((paths) => {
        void refreshTree();
        const d = docRef.current;
        if (!d?.path || conflictOpen.current) return;
        if (paths.length && !paths.some((p) => samePath(p, d.path!))) return;
        void (async () => {
          const m = await fsApi.fileModified(d.path!).catch(() => null);
          if (m === null) {
            setDoc({ ...d, path: null });
            setToast({ kind: 'error', sticky: true, text: `"${d.name}" was deleted or moved outside Easy Markdown. Your text is still here: use Save as to keep it.` });
          } else if (m !== d.mtime) {
            if (textRef.current === d.saved) {
              await reloadFromDisk(d.path!);
              setToast({ kind: 'info', text: `Reloaded "${d.name}": it changed outside Easy Markdown.` });
            } else {
              const choice = await askConflict(d);
              if (choice === 'disk') await reloadFromDisk(d.path!);
              if (choice === 'mine') { setDoc({ ...d, mtime: m }); void save(); }
            }
          }
        })();
      }),
      onPathsDropped(async ({ opened, skipped }) => {
        if (skipped) setToast({ kind: 'info', text: `Skipped ${skipped} item${skipped > 1 ? 's' : ''}: only Markdown files and folders open here.` });
        const first = opened.find((o) => o.isDir) ?? opened[0];
        if (!first) return;
        try { await openOpened(await fsApi.activatePath(first.path)); } catch (e) { fail(e); }
        if (opened.length > 1) setToast({ kind: 'info', text: `Opened "${basename(first.path)}". Drop one file or folder at a time.` });
      }),
      onCloseRequested(async () => {
        const d = docRef.current;
        if (!d || textRef.current === d.saved) return true;
        return ensureSaved();
      }),
    ];
    return () => { unsubs.forEach((p) => void p.then((un) => un())); };
    // registered once; everything inside reads refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------- layout ----------
  useEffect(() => { localStorage.setItem('em.layout', JSON.stringify(layout)); }, [layout]);
  useEffect(() => {
    const root = document.documentElement;
    if (layout.theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = layout.theme;
  }, [layout.theme]);
  useEffect(() => {
    const mq = matchMedia(NARROW);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const toggle = (k: 'explorer' | 'preview' | 'scrollSync' | 'statusBar' | 'navbar' | 'focus' | 'reader') =>
    setLayout((l) => ({ ...l, [k]: !l[k] }));
  const showPreview = layout.reader || (layout.preview && !narrow && !layout.focus);

  // ---------- render (debounced) ----------
  useEffect(() => {
    const t = setTimeout(() => setBlocks(renderBlocks(text)), RENDER_MS);
    return () => clearTimeout(t);
  }, [text]);

  // ---------- scroll sync ----------
  const anchors = () => {
    const pv = previewRef.current!;
    return cleanAnchors(previewAnchors(pv), viewRef.current!.state.doc.lines, pv.scrollHeight);
  };
  // The pane the user scrolls drives the other until 200 ms after its last scroll event.
  const take = (pane: 'editor' | 'preview') => {
    const d = driver.current;
    if (d && d.pane !== pane && performance.now() < d.until) return false;
    driver.current = { pane, until: performance.now() + 200 };
    return true;
  };
  const syncFromEditor = useCallback(() => {
    const view = viewRef.current;
    const pv = previewRef.current;
    if (!view || !pv || !layout.scrollSync || !showPreview || layout.reader || !take('editor')) return;
    const sd = view.scrollDOM;
    let top: number;
    if (sd.scrollTop + sd.clientHeight >= sd.scrollHeight - 2) top = pv.scrollHeight;
    else {
      const y = sd.getBoundingClientRect().top - view.documentTop; // document y at the top edge of the editor
      const block = view.lineBlockAtHeight(y);
      const line = view.state.doc.lineAt(block.from).number - 1 + Math.min(1, Math.max(0, (y - block.top) / (block.height || 1)));
      top = interpolate(anchors(), line, 'line');
    }
    pv.scrollTop = top;
  }, [layout.scrollSync, layout.reader, showPreview]);

  const syncFromPreview = () => {
    const view = viewRef.current;
    const pv = previewRef.current;
    if (!view || !pv || !layout.scrollSync || layout.reader || !take('preview')) return;
    const sd = view.scrollDOM;
    if (pv.scrollTop + pv.clientHeight >= pv.scrollHeight - 2) { sd.scrollTop = sd.scrollHeight; return; }
    const line = interpolate(anchors(), pv.scrollTop, 'top');
    const d = view.state.doc;
    const n = Math.min(d.lines, Math.floor(line) + 1);
    const block = view.lineBlockAt(d.line(n).from);
    // documentTop moves with scrolling; the gap between it and the scroll origin (content padding) does not
    const pad = view.documentTop - sd.getBoundingClientRect().top + sd.scrollTop;
    sd.scrollTop = block.top + (line - Math.floor(line)) * block.height + pad;
  };
  useEffect(() => { syncFromEditor(); }, [blocks, syncFromEditor]);

  // ---------- editor events ----------
  const events = {
    onChange: (t: string) => {
      setText(t);
      textRef.current = t;
      clearTimeout(autoTimer.current);
      if (layoutRef.current.autosave && docRef.current?.path) autoTimer.current = window.setTimeout(() => void save(), AUTOSAVE_MS);
    },
    onCursor: (line: number, col: number) => setCursor({ line, col }),
    onHistory: (u: boolean, r: boolean) => setHist((h) => (h.undo === u && h.redo === r ? h : { undo: u, redo: r })),
    onScroll: syncFromEditor,
  };

  // ---------- tree actions ----------
  const targetDir = (): string | null => {
    const ws = wsRef.current;
    if (!ws) return null;
    const sel = selected ? findNode(ws.tree, selected) : undefined;
    if (sel?.isDir) return sel.path;
    if (sel) return findParent(ws.tree, sel.path) ?? ws.root;
    return ws.root;
  };
  const createInTree = async (kind: 'file' | 'folder') => {
    const ws = wsRef.current;
    const dir = targetDir();
    if (!ws || !dir) return;
    const siblings = samePath(dir, ws.root) ? ws.tree : (findNode(ws.tree, dir)?.children ?? []);
    try {
      const path = kind === 'file'
        ? await fsApi.createFile(dir, uniqueName('Untitled', '.md', siblings))
        : await fsApi.createFolder(dir, uniqueName('New folder', '', siblings));
      if (!samePath(dir, ws.root)) setExpanded((s) => new Set(s).add(dir));
      await refreshTree();
      if (kind === 'file') await openFile(path);
      setSelected(path);
      setRenaming(path);
    } catch (e) { fail(e); }
  };

  const rename = async (path: string, name: string) => {
    const old = basename(path);
    const trimmed = name.trim();
    if (!trimmed || trimmed === old) return;
    // "Notes" for "notes.md" keeps the extension, like Explorer with extensions hidden
    const node = wsRef.current ? findNode(wsRef.current.tree, path) : undefined;
    const isFile = !node?.isDir;
    const next = isFile && ext(old) && !ext(trimmed) ? trimmed + ext(old) : trimmed;
    try {
      const newPath = await fsApi.renamePath(path, next);
      const d = docRef.current;
      if (d?.path && isWithin(d.path, path)) {
        const moved = newPath + d.path.slice(path.length);
        setDoc({ ...d, path: moved, name: basename(moved) });
      }
      setSelected(newPath);
      await refreshTree();
    } catch (e) { fail(e); }
  };

  const renameTitle = (name: string) => {
    const d = docRef.current;
    if (!d) return;
    if (d.path) void rename(d.path, name);
    else setDoc({ ...d, name: ext(name) ? name : `${name}.md` }); // used as the suggested name on save
  };

  const askTrash = (path: string) => {
    const name = basename(path);
    const isDir = !!findNode(wsRef.current?.tree ?? [], path)?.isDir;
    setConfirm({
      title: `Move "${name}" to the Recycle Bin?`,
      body: `${isDir ? 'The folder and everything in it go' : 'It goes'} to the Windows Recycle Bin, where you can restore it.`,
      confirm: 'Move to Recycle Bin',
      danger: true,
      onConfirm: async () => {
        try {
          await fsApi.deleteToTrash(path);
          const d = docRef.current;
          if (d?.path && isWithin(d.path, path)) { clearTimeout(autoTimer.current); closeDoc(); }
          setSelected(null);
          await refreshTree();
          setToast({ kind: 'info', text: `Moved "${name}" to the Recycle Bin.` });
        } catch (e) { fail(e); }
      },
    });
  };

  // ---------- export, print, outline ----------
  const doExport = async (format: ExportFormat) => {
    const d = docRef.current;
    if (!d) return;
    setExporting(format);
    try {
      const out = await exportDocument(textRef.current, format, stem(d.name), d.path);
      if (out) { setMenu(null); setToast({ kind: 'info', text: `Exported to ${out}` }); }
    } catch (e) { fail(e); } finally { setExporting(null); }
  };
  const print = () => {
    setBlocks(renderBlocks(textRef.current)); // print what is on screen now, not 150 ms ago
    setMenu(null);
    requestAnimationFrame(() => window.print());
  };
  const goToLine = (line: number) => {
    setMenu(null);
    if (layout.reader) {
      previewRef.current?.querySelector<HTMLElement>(`[data-line="${line}"]`)?.scrollIntoView({ block: 'start' });
      return;
    }
    const view = viewRef.current;
    if (!view) return;
    const pos = view.state.doc.line(Math.min(line + 1, view.state.doc.lines)).from;
    view.dispatch({ selection: { anchor: pos }, scrollIntoView: true });
    view.scrollDOM.scrollTop = view.lineBlockAt(pos).top;
    view.focus();
  };
  const format = (k: FormatKind) => { if (viewRef.current) runFormat(viewRef.current, k); };

  // ---------- global keys ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && !e.shiftKey && !e.altKey && (k === 's' || k === 'o' || k === 'n')) {
        e.preventDefault(); // Ctrl+N would open a new browser window inside WebView2
        if (k === 's') { if (docRef.current) void save(); }
        if (k === 'o') void openFileDialog();
        if (k === 'n') void newFile();
        return;
      }
      // a reload would throw away unsaved text
      if (import.meta.env.PROD && (e.key === 'F5' || (mod && k === 'r'))) { e.preventDefault(); return; }
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      if (menu) { setMenu(null); document.querySelector<HTMLElement>('[aria-label="Menu"].ib')?.focus(); }
      else if (layout.explorer && narrow) toggle('explorer');
      else if (layout.focus) toggle('focus');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!isTauri()) {
    return (
      <main className="fatal">
        <h1>Easy Markdown runs as a desktop app</h1>
        <p>Start it with <code>npm run tauri dev</code>, or install the Windows build.</p>
      </main>
    );
  }

  const st = stats(text);
  const readMin = Math.max(1, Math.round(st.words / 200));
  const saveLabel = !doc ? '' : saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Not saved' : dirty ? 'Unsaved' : doc.path ? 'Saved' : 'New file';
  const overlay = narrow && ((layout.explorer && !!(doc || workspace)) || menu !== null);
  const cls = [
    'app',
    layout.focus && 'is-focus',
    layout.reader && 'is-reader',
    !showPreview && 'no-preview',
    !layout.navbar && 'no-navbar',
    narrow && 'is-narrow',
  ].filter(Boolean).join(' ');

  return (
    <div className={cls}>
      {(doc || workspace) && layout.explorer && !layout.focus && (
        <Explorer
          root={workspace?.root ?? null}
          tree={workspace?.tree ?? []}
          currentPath={doc?.path ?? null}
          selectedPath={selected}
          renamingPath={renaming}
          expanded={expanded}
          onSelect={setSelected}
          onOpen={(p) => void openFile(p)}
          onToggle={(p) => setExpanded((s) => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n; })}
          onCreate={(k) => void createInTree(k)}
          onRenameStart={setRenaming}
          onRename={(p, name) => void rename(p, name)}
          onTrash={askTrash}
          onOpenFolder={() => void openFolderDialog()}
          onClose={() => toggle('explorer')}
        />
      )}

      <main className="main">
        {!doc && !workspace ? (
          <StartScreen
            recents={recents}
            onNew={() => void newFile()}
            onOpenFile={() => void openFileDialog()}
            onOpenFolder={() => void openFolderDialog()}
            onRecent={(p) => void openRecent(p)}
          />
        ) : (
          <>
            <h1 className="sr-only">{doc?.name ?? (workspace ? basename(workspace.root) : 'Easy Markdown')}</h1>
            {layout.navbar && !layout.focus && (
              <NavBar
                title={doc?.name ?? ''}
                dirty={dirty}
                explorerOpen={layout.explorer}
                menuOpen={menu !== null}
                canUndo={hist.undo}
                canRedo={hist.redo}
                onExplorer={() => toggle('explorer')}
                onMenu={() => setMenu((m) => (m ? null : 'main'))}
                onUndo={() => { if (viewRef.current) { undo(viewRef.current); viewRef.current.focus(); } }}
                onRedo={() => { if (viewRef.current) { redo(viewRef.current); viewRef.current.focus(); } }}
                onFormat={format}
                onRename={renameTitle}
                onExport={() => setMenu('export')}
              />
            )}

            <div className="workspace">
              <div className="pane-editor">
                <Editor fileId={doc ? String(loadKey) : null} initial={initial} events={events} viewRef={viewRef} />
                {!doc && (
                  <div className="no-doc">
                    <p>Pick a file on the left, or start a new one.</p>
                    <button type="button" className="btn primary" onClick={() => void newFile()}>New file</button>
                  </div>
                )}
              </div>

              {!layout.focus && (
                <div className="buttonbar" role="toolbar" aria-label="View" aria-orientation="vertical">
                  <div>
                    <IconButton variant="bar" tipSide="left" icon={PanelTop} label="Top bar" pressed={layout.navbar} onClick={() => toggle('navbar')} />
                    <IconButton variant="bar" tipSide="left" icon={Columns2} label="Preview" pressed={layout.preview} disabled={narrow} onClick={() => toggle('preview')} />
                    <IconButton variant="bar" tipSide="left" icon={Eye} label="Reader mode" pressed={layout.reader} onClick={() => toggle('reader')} />
                  </div>
                  <div>
                    <IconButton variant="bar" tipSide="left" icon={Crosshair} label="Focus mode" onClick={() => setLayout((l) => ({ ...l, focus: true, reader: false }))} />
                    <IconButton variant="bar" tipSide="left" icon={ArrowDownUp} label="Scroll sync" pressed={layout.scrollSync} onClick={() => toggle('scrollSync')} />
                    <IconButton variant="bar" tipSide="left" icon={PanelBottom} label="Status bar" pressed={layout.statusBar} onClick={() => toggle('statusBar')} />
                  </div>
                </div>
              )}

              <div className="pane-preview" ref={previewRef} onScroll={syncFromPreview} role="document" aria-label="Preview">
                {text.trim() === ''
                  ? <p className="empty-note center">Nothing to preview yet.</p>
                  : <Preview blocks={blocks} />}
              </div>
            </div>

            {layout.focus && (
              <IconButton variant="bar" className="exit-focus" tipSide="left" icon={Minimize2} label="Leave focus mode (Esc)" onClick={() => toggle('focus')} />
            )}

            {layout.statusBar && !layout.focus && (
              <footer className="statusbar">
                <div>
                  {doc && <span className={`save-state${dirty || saveState === 'error' ? ' is-dirty' : ''}`}>{saveLabel}</span>}
                  <span>{st.words} words</span><span>{st.lines} lines</span><span>Ln {cursor.line}, Col {cursor.col}</span>
                </div>
                <div><span>~{readMin} min read</span><span>{st.chars.toLocaleString()} characters</span></div>
              </footer>
            )}
          </>
        )}
      </main>

      {menu && !layout.focus && (
        <Menu
          view={menu}
          setView={setMenu}
          onClose={() => setMenu(null)}
          hasDoc={!!doc}
          exporting={exporting}
          headings={outline}
          theme={layout.theme}
          autosave={layout.autosave}
          onTheme={(theme) => setLayout((l) => ({ ...l, theme }))}
          onAutosave={(autosave) => setLayout((l) => ({ ...l, autosave }))}
          onNew={() => { setMenu(null); void newFile(); }}
          onOpenFile={() => { setMenu(null); void openFileDialog(); }}
          onOpenFolder={() => { setMenu(null); void openFolderDialog(); }}
          onSave={() => { setMenu(null); void save(); }}
          onSaveAs={() => { setMenu(null); void save(true); }}
          onExport={(f) => void doExport(f)}
          onPrint={print}
          onHeading={goToLine}
        />
      )}

      {overlay && <div className="scrim" onClick={() => { setMenu(null); setLayout((l) => ({ ...l, explorer: false })); }} />}

      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
      <Toast state={toast} onClose={closeToast} />
    </div>
  );
}
